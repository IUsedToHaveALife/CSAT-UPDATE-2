from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [('csat_v2', '0005_accessledger')]
    operations = [migrations.CreateModel(name='ContestCopy', fields=[
        ('id', models.AutoField(primary_key=True, serialize=False, auto_created=True, verbose_name='ID')),
        ('source', models.ForeignKey(to='judge.contest', related_name='+', on_delete=models.PROTECT)),
        ('destination', models.ForeignKey(to='judge.organization', on_delete=models.PROTECT)),
        ('contest', models.OneToOneField(to='judge.contest', on_delete=models.CASCADE)),
        ('creator', models.ForeignKey(to='judge.profile', null=True, on_delete=models.SET_NULL)),
        ('source_version', models.CharField(max_length=64)),
    ], options={'unique_together': {('source', 'destination')}})]
